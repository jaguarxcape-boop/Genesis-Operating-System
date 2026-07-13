<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Daily Fees Collected</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
               		  <tr>
     
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="7" style="padding:1%;">PERODIC FEES COLLECTION CHECK</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">Please Select Date below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="7">Select Date &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            <input type="text" name="fdate" id="date1" size="20"  required = "reqquired" />
            
            &nbsp;&nbsp;&nbsp;&nbsp;
            End Date
            &nbsp;
            <input type="text" name="ldate" id="date" size="20" />          </td> </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="8%"></td> <td width="29%">
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td colspan="5"></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="7">
                <?php
				if(isset($_POST['send']))
				{
					$fess_date = $_POST['fdate'];
					$fess_date2 = $_POST['ldate'];
					
					$date_fees = getDate1($fess_date);
					$date_fees2 = getDate1($fess_date2);
					
					$num = 1;
						
						if(($fess_date =='') && ($fess_date2 == '')	)
						{
							echo "Please make sure your select date before submiting"; exit;
						}
						else if (($fess_date != '' ) && ($fess_date2 == '')	)
						{
							$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno, amount,
						 				fdate,	t4.class, receiptno from schoolacc.fees_pay_tb as t1
										left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
										left JOIN schoolacc.student_fees_list as t3 on t3.st_fees_id = t1.st_fees_id
										left JOIN schoolinfo.class as t4 on t4.cid = t3.cid 
										WHERE fdate = '$date_fees' 
										order by fdate");
						}
						else if (($fess_date != '' ) && ($fess_date2 != '')	)
						{
						
						$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno, amount,
						 				fdate,	t4.class, receiptno from schoolacc.fees_pay_tb as t1
										left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
										left JOIN schoolacc.student_fees_list as t3 on t3.st_fees_id = t1.st_fees_id
										left JOIN schoolinfo.class as t4 on t4.cid = t3.cid 
										WHERE fdate >= '$date_fees' and  fdate <= '$date_fees2'
										order by fdate");
						}
						else if (($fess_date == '' ) && ($fess_date2 != '')	)
						{
							echo "Please select First date before submiting"; exit;
						}
					
					
					?>
                    </td>
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    <td > No.</td>
                     <td > Name of Student	</td>
                      <td width="12%" > Student ID	</td>
                       <td width="11%" > Class	</td>
                        <td width="13%" > Amount Paid	</td>
                         <td width="11%" > Date	</td>
                          <td width="16%" > Receipt No.	</td>
                  </tr>
                  
                  <?php
				  while($row = mysql_fetch_array($query))
				  {
					  if($num%2 ==1)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#DDD">
                    <td > <?php  echo $num; ?></td>
                     <td > <?php  echo $row['name']; ?>	</td>
                      <td >  <?php  echo $row['regno']; ?></td>
                       <td > <?php  echo $row['class']; ?>	</td>
                        <td >  <?php  echo $row['amount']; ?>	</td>
                         <td >  <?php  
			
						$yr = substr($row['fdate'],0,4);
						$mt = substr($row['fdate'],5,2);
						$dy = substr($row['fdate'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JAN";
							break;
							case 2:
							$month = "FEB";
							break;
							case 3:
							$month = "MAR";
							break;
							case 4:
							$month = "APR";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUG";
							break;
							case 9:
							$month = "SEP";
							break;
							case 10:
							$month = "OCT";
							break;
							case 11:
							$month = "NOV";
							break;
							case 12:
							$month = "DEC";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						
						 ?>	</td>
                          <td > <?php  echo $row['receiptno']; ?>	</td>
                  </tr>
                   
                   <?php
					  }
                    if($num%2 == 0)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#AAA">
                    <td > <?php  echo $num; ?></td>
                     <td > <?php  echo $row['name']; ?>	</td>
                      <td >  <?php  echo $row['regno']; ?></td>
                       <td > <?php  echo $row['class']; ?>	</td>
                        <td >  <?php  echo $row['amount']; ?>	</td>
                         <td >  <?php  
			
						$yr = substr($row['fdate'],0,4);
						$mt = substr($row['fdate'],5,2);
						$dy = substr($row['fdate'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JAN";
							break;
							case 2:
							$month = "FEB";
							break;
							case 3:
							$month = "MAR";
							break;
							case 4:
							$month = "APR";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUG";
							break;
							case 9:
							$month = "SEP";
							break;
							case 10:
							$month = "OCT";
							break;
							case 11:
							$month = "NOV";
							break;
							case 12:
							$month = "DEC";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						
						 ?>	</td>
                          <td > <?php  echo $row['receiptno']; ?>	</td>
                  </tr>
                   
                   <?php
					  }
				   $num++;
				  }
                   
				}
				
				function getDate1($date1)
				{
					$day = substr($date1,3,2);
					$mon = substr($date1,0,2);
					$year = substr($date1,6,4);
			
					$date = $year. '-'.$mon. '-'.$day;
					return $date;
			
				}
				
				?>
                
             
          
        
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
        </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                   
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>