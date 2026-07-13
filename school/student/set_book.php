<?php
include_once("../connections/connection.php");

	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>books</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">BOOKS GIVEN TO STUDENTS</td> </tr>
               <tr>
               <td colspan="3" style="color:#09C; font-weight:bold;">
               Please enter name of other books given to students <?php
				 if(isset($_POST['send']))
				 {
					 // get session from oth_fees_head
					 $fs_head = mysql_query("SELECT session from schoolacc.oth_fees_head limit 1") or die(mysql_error());
					 $sf_ft = mysql_fetch_array($fs_head);
					 $csession = 	$sf_ft['session'];
					 $oth1 = $_POST['oth1'];
					  $oth2 = $_POST['oth2'];
					   $oth3 = $_POST['oth3'];
					    $oth4 = $_POST['oth4'];
						 $oth5 = $_POST['oth5'];
						  $oth6 = $_POST['oth6'];
						   $oth7 = $_POST['oth7'];
						    $oth8 = $_POST['oth8'];
							 $oth9 = $_POST['oth9'];
							  $oth10 = $_POST['oth10'];
							   
						
						$sess_query = mysql_query("SELECT * from schoolinfo.stud_oth_book ") or die(mysql_error());
						if(mysql_num_rows($sess_query) ==1)
						{
							//update oth_fees_table
							$update_query = mysql_query("UPDATE schoolinfo.stud_oth_book
									set oth1 = '$oth1', oth2 = '$oth2',oth3 ='$oth3', oth4 ='$oth4', oth5 ='$oth5', oth6 ='$oth6',
									oth7 ='$oth7', oth8 ='$oth8', oth9 ='$oth9', oth10 = '$oth10'
									WHERE odid = 1") or die(mysql_error());
						}
						else
						{
						$insert_query = mysql_query("insert into schoolinfo.stud_oth_book
												( oth1, oth2,oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10)
												values('$oth1','$oth2','$oth3','$oth4','$oth5','$oth6','$oth7','$oth8',
												'$oth9','$oth10')") or die(mysql_error()) ;
						}
				 }
				 
				 /// fetch and display query results
				 $fetch_query = mysql_query("SELECT * from schoolinfo.stud_oth_book ") or die(mysql_error());
					$row = mysql_fetch_array($fetch_query);
				 
				 ?>
                 
                 </td> 
                                                </tr>
      <form name="frm" action="" method="post">
   		  <tr>
   		    <td width="16%" class="gred">Other Books 1</td> 
   		    <td colspan="2">    <input type="text" name="oth1" size="40" value="<?php echo $row['oth1']; ?>"/> 	</td>
 		    </tr>
           <tr>
          <td width="16%" class="gred">Other Books 2</td> 
          <td colspan="2">    <input type="text" name="oth2" size="40" value="<?php echo $row['oth2']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 3</td> 
          <td colspan="2">    <input type="text" name="oth3" size="40" value="<?php echo $row['oth3']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 4</td> 
          <td colspan="2">    <input type="text" name="oth4" size="40" value="<?php echo $row['oth4']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 5</td> 
          <td colspan="2">    <input type="text" name="oth5" size="40" value="<?php echo $row['oth5']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred"> Other Books 6</td> 
          <td colspan="2">    <input type="text" name="oth6" size="40" value="<?php echo $row['oth6']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 7</td> 
          <td colspan="2">    <input type="text" name="oth7" size="40" value="<?php echo $row['oth7']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 8</td> 
          <td colspan="2">    <input type="text" name="oth8" size="40" value="<?php echo $row['oth8']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 9</td> 
          <td colspan="2">    <input type="text" name="oth9" size="40" value="<?php echo $row['oth9']; ?>"/> 	</td>
          </tr>
           <tr>
          <td width="16%" class="gred">Other Books 10</td> 
          <td colspan="2">    <input type="text" name="oth10" size="40" value="<?php echo $row['oth10']; ?>"/> 	</td>
          </tr>
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>
          
          
     <tr>
     	<td> </td> <td colspan="2"> </td>
     </tr>           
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