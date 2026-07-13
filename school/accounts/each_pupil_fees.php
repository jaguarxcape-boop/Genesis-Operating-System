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
                                               		    <td class="ui-corner-top" colspan="5" style="padding:1%;">STUDENT'S FEES PAYMENT</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">Please Student ID below</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td colspan="5" class="gred">Student ID&nbsp;&nbsp;&nbsp;&nbsp;
            <input type="text" name="studid" size="30"  /> 
            
</td> 
          </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="9%"></td> <td width="40%" align="center">
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td colspan="3"></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="7">
                <?php
				if(isset($_POST['send']))
				{
					$studid = $_POST['studid'];
					
					$num = 1;
						
						if(($studid == ''))
						{
							echo "Please make sure you have entered student ID before submiting"; exit;
						}
						
						else 
						{
						
						$result = "SELECT fdate, amount, receiptno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) 
											as name, regno from schoolacc.fees_pay_tb as t1 
											left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
											WHERE t1.session = '$gt_sess' and t2.regno='$studid'";
						}
						$query = mysql_query($result)or die(mysql_error());
						$query1 = mysql_query($result)or die(mysql_error());
						$rw_name = mysql_fetch_array($query1);
	
					?>
              </td>
              
                    </tr>
                    
                    <tr align="center">
                    	<td colspan="5"  style="font-weight:bold; color:#006"> <?php  echo "Name : ".strtoupper($rw_name['name']) . " Student ID : " . strtoupper($rw_name['regno']);  ?></td>
                    
                    </tr>
                    
                    <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                    <td > No.</td>
                     <td >Date</td>
                      <td width="17%" >Receipt No	</td>
                      <td> Amount Paid</td>
                       
                          
                  </tr>
                  
                  <?php
				  while($row = mysql_fetch_array($query))
				  {
					  if($num%2 ==1)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#DDD">
                    <td > <?php  echo $num; ?></td>
                       <td>  <?php 

		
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
						
						
						 ?></td>
                        <td >  <?php  echo $row['receiptno']; ?>	</td>
                         <td >  <?php  echo $row['amount']; ?>	</td>
                          
                  </tr>
                   
                   <?php
					  }
                    if($num%2 == 0)
					  {
				  ?>
					 
                    
                    <tr style="background-color:#AAA">
                    <td > <?php  echo $num; ?></td>
                       <td>  <?php 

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
						
						
						 ?></td>
                        <td >  <?php  echo $row['receiptno']; ?>	</td>
                         <td >  <?php  echo $row['amount']; ?>	</td>
                  </tr>
                   
                   <?php
					  }
				   $num++;
				  }
                   ?>
				   <tr>
                   		<td colspan="5" align="center"> 
                        	<form action="each_pupil_fees_p.php" method="post" target="_blank">
                            <input type="hidden" name="studid" value="<?php echo $studid; ?>" />
                            <input type="submit" name="print" value="Print" id="send" />
                            </form>
                        </td>
                   
                   </tr>
				   
                   
                  <?php 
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