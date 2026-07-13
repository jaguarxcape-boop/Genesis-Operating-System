<?php
include_once("../connections/connection.php");

	//get current session 
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Monthly Fees Collected</title>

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
                                               		    <td class="ui-corner-top" colspan="7" style="padding:1%;">TERMS FEES COLLECTION CHECK</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">Please Select Date below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="7">Session&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            <select name="session" required= "required">
      		<option value=""> -- Session --</option>
         <?php
		 $qu_session = mysql_query("SELECT session from schoolinfo.academic_year
									ORDER BY session desc ");
			while($rw_sess = mysql_fetch_array($qu_session))
			{
		 ?>
            <option value="<?php echo $rw_sess['session']; ?>" > <?php echo $rw_sess['session']; ?> </option>
            <?php
			}
			?>
      </select>
</td> 
          </tr>
         
          
   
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
					
					$csession = $_POST['session'];;
					
					
					$num = 1;
						
						if(($csession == '') )
						{
							echo "Please make sure your select academic year and term before submiting"; exit;
						}
						
						else 
						{
						
						$query = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno, amount,
						 				fdate,	t4.class, receiptno from schoolacc.fees_pay_tb as t1
										left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
										left JOIN schoolacc.student_fees_list as t3 on t3.st_fees_id = t1.st_fees_id
										left JOIN schoolinfo.class as t4 on t4.cid = t3.cid 
										WHERE  t1.session = '$csession'
										order by fdate") or die(mysql_error());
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
							default:
							$month = '';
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