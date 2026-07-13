<?php
	include_once("../connections/connection.php");
	//include_once("../admission/viewpics.php");
	 
	 
	//get form variables
	$studid = $_GET['regno'];
	$level = $_GET['l'];
	
	
	// get student details from the database
	$query_session = mysql_query("SELECT session, year from schoolassess.current_session");
	$gt_session = mysql_fetch_assoc($query_session);
	$csession =	$gt_session['session'];
	$year = $gt_session['year'];
	$term =  substr($csession,4,1);
	
	
	$query_student = mysql_query("SELECT regno, t1.studid, concat(title, ' ', fname, ' ', IFNULL(mname, ' '),' ', lname) as name,
								t2.arrears,t2.amount_paid, t2.term_fees, t2.total_amount, t2.st_fees_id, ad_fee, 
								t2.amount_left, t3.class from schoolinfo.student_tb as t1
								left JOIN schoolacc.student_fees_list as t2 on t2.studid = t1.studid
								left JOIN schoolinfo.class as t3 on t3.cid = t2.cid
								WHERE t2.studid ='$studid' and t2.session = '$csession'") or die(mysql_error());
	$fetch_student = mysql_fetch_array($query_student);
	
	$qu_ad = mysql_query("SELECT count(t1.studid) as ct from schoolacc.student_fees_list as t1
							WHERE t1.studid = '$studid'") or die(mysql_error());
	$ft_adm = mysql_fetch_array($qu_ad);
	$adm = $ft_adm['ct'];
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Fees Payment</title>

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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS FEES PAYMENT</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please complete the fees paid and submit</td> 
                                                </tr>
      <form name="frm" action="pay_feescon.php" method="post">
                                                            
        <tr>
          <td width="16%" class="gred">Name of Pupil</td>
          <td colspan="2">
          <input type="text" value="<?php echo $fetch_student['name']; ?>" id="disabled"  size="50" disabled="disabled"/>
          				<input type="hidden" name="fees_id" value="<?php  echo $fetch_student['st_fees_id']?>" />
   				  <input type="hidden" name="studid" value="<?php  echo $fetch_student['studid']?>" />
                        <input type="hidden" name="csess" value="<?php echo $csession ?>" />
                        Student ID
                        <input type="text" value="<?php echo $fetch_student['regno']?>"  id="disabled" disabled="disabled" size="16"/>                  </td>
           </tr>
        
         <tr>
          <td width="16%" class="gred">Academic Year</td><td width="62%">
          <input type="text" value="<?php echo $year; ?>" disabled="disabled" id="disabled" size="15" />
          &nbsp;&nbsp;Term <input type="text" value="<?php  echo $term ?>"  id="disabled" disabled="disabled" size="5"/>
          &nbsp;&nbsp; Class
          <input type="text" value="<?php echo $fetch_student['class'] ?>" disabled="disabled" id="disabled" size="18" />
           </td> <td width="22%" rowspan="5">
          <img src="../admission/viewpics.php?id=<?php echo $fetch_student['studid'];?>" alt="student picture" 
                height="150" width="140" id="pics"/>
               </td>
          </tr>
          
          <tr>
          <td width="16%" class="gred">
          <?php
		  if($adm == 1)
		  {
			  echo "Admission Fee";
		   }
		   else
		   {
          	echo "Arrears";
		   }
		  ?>
		  
		  </td><td>
          <input type="text" value="<?php
		  	if($adm == 1)
		  {
			  echo $fetch_student['ad_fee'];
		   }
		   else
		   {
		   echo $fetch_student['arrears'] ;
		   }
		   ?>" disabled="disabled" id="disabled" size="15" />
           </td> 
          </tr>
  		 
         <tr>
          <td width="16%" class="gred">Term's Fees </td><td>
          <input type="text" value="<?php echo $fetch_student['term_fees'] ?>" disabled="disabled" id="disabled" size="15" />
           </td> 
         </tr>
          
          <tr>
          <td width="16%" class="gred">Total Amount</td><td>
          	<input type="text" value="<?php echo $fetch_student['total_amount'] ?>" disabled="disabled" id="disabled" size="15" />
           </td> 
          </tr>
          <tr>
          <td width="16%" class="gred">Amount Paid</td><td>
          <input type="text" value="<?php if ($fetch_student['amount_paid'] =='')
		  								{
											echo "0";
										} else {echo $fetch_student['amount_paid']; }?>" 
          disabled="disabled" id="disabled" size="15" />
           </td> 
          </tr>
          <tr>
          <td width="16%" class="gred">Amount Left</td><td colspan="2">
          	<input type="text" value="<?php echo $fetch_student['amount_left'] ?>" disabled="disabled" id="disabled" size="15" />
            &nbsp; &nbsp; &nbsp; &nbsp;
             Date <input type="text" name="fdate" size="20" required ="required" id="date1" /> 
            
          </td> 
          </tr>
          <tr>
          <td width="16%" style="font-size:16px" class="gred"><strong>Pay IN </strong></td><td colspan="2">
         	<span style="font-weight:bold; font-family:Arial, Helvetica, sans-serif">GH¢</span> <input type="text" name="pay" size="10" required= "required">
         &nbsp;&nbsp;<span style="font-weight:bold; font-family:Arial, Helvetica, sans-serif"> Pesswaes</span> <input type="text" size="4" name="pes" maxlength="2"  />
          &nbsp;&nbsp;<span style="font-weight:bold; font-family:Arial, Helvetica, sans-serif"> Cheque No.</span>
          <input type="text" name="cheque"  />
          </td> 
          </tr>
          
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>           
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